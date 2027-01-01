// The sharp aerial photos were taken in spring: brown lawns, bare trees. The coarse ones are from summer. So what is green in the coarse one gives the sharp one its color, and the sharp one keeps every detail of its own.
// Streets and roofs stay as they are, and a sharp photo that already is from summer hardly changes. Without that the edge of every sharp square is an edge between brown and green.
const step = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

/** The mean over r cells to both sides, along the rows (by 1, next n) or the columns (by n, next 1). */
function along(v, out, n, r, by, next) {
  const w = 1 / (2 * r + 1), last = n - 1;
  for (let j = 0; j < n; j++) {
    const at = j * next;
    let sum = (r + 1) * v[at];
    for (let i = 1; i <= r; i++) sum += v[at + Math.min(i, last) * by];
    for (let i = 0; i < n; i++) { out[at + i * by] = sum * w; sum += v[at + Math.min(i + r + 1, last) * by] - v[at + Math.max(i - r, 0) * by]; }
  }
  return out;
}
const mean = (v, n, r) => along(along(v, new Float32Array(n * n), n, r, 1, n), new Float32Array(n * n), n, r, n, 1);

/** Changes the sharp photo, and says whether it did. d: its colors, RGBA, `all` by `all` pixels, `edge` of them on every side a rim. c: the coarse one right inside the rim, RGBA, n by n cells. wide: how many meters a cell is.
 *  roofs: which cells a house stands on, or null: nothing is green there, whatever the coarse one shows. It may be older than the house. */
export function summer(d, all, edge, c, n, wide, roofs = null) {
  const k = Math.round((all - 2 * edge) / n), m = n * n, [R, G, B, L, L2, lush] = Array.from({ length: 6 }, () => new Float32Array(m)), bare = new Uint8Array(m);
  let some = false;
  for (let o = 0; o < m; o++) { lush[o] = step(1, 1.16, c[4 * o + 1] / Math.max(1, c[4 * o], c[4 * o + 2])) * (c[4 * o + 3] > 250); some ||= lush[o] > 0.05; }
  if (!some) return false;
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) {
    for (let v = 0; v < k; v++) for (let u = 0, q = 4 * ((edge + j * k + v) * all + edge + i * k); u < k; u++, q += 4) { const r = d[q], g = d[q + 1], b = d[q + 2], l = 0.3 * r + 0.59 * g + 0.11 * b; R[o] += r; G[o] += g; B[o] += b; L[o] += l; L2[o] += l * l; if (d[q + 3] < 250) bare[o] = 1; }
    for (const a of [R, G, B, L, L2]) a[o] /= k * k;
  }
  const cells = (meters) => Math.max(1, Math.round(meters / wide)), near = mean(L, n, cells(1.25)), near2 = mean(L2, n, cells(1.25)), light = mean(L, n, cells(3.5)), woods = mean(lush, n, cells(10)), much = new Float32Array(m), seen = Math.min(1, Math.sqrt(0.25 * k / wide)); // seen: how much of the texture is left when a pixel is a meter wide
  for (let o = 0; o < m; o++) {
    if (bare[o] || roofs?.[o] || lush[o] < 0.01) continue;
    const l = L[o], rough = Math.sqrt(Math.max(0, near2[o] - near[o] ** 2)) / Math.max(20, near[o]), wood = step(0.72, 0.93, woods[o]) * (1 - step(150, 190, l)); // where everything around is green in summer only what is very smooth is a street
    const hard = step(70, 105, l) * (1 - step(1, 1.1, R[o] / Math.max(1, B[o]))) * (1 - step((0.1 - 0.05 * wood) * seen, (0.17 - 0.07 * wood) * seen, rough)); // a street, a roof: gray, smooth, and not in the shade
    much[o] = lush[o] * (1 - hard) * (1 - 0.6 * step(1.03, 1.15, G[o] / Math.max(1, R[o], B[o])));
  }
  for (let y = 0; y < all; y++) {
    const v = Math.max(0, Math.min(n - 1.001, (y - edge + 0.5) / k - 0.5)), j = Math.floor(v), t = v - j;
    for (let x = 0; x < all; x++) {
      const u = Math.max(0, Math.min(n - 1.001, (x - edge + 0.5) / k - 0.5)), i = Math.floor(u), s = u - i, o = j * n + i, p00 = (1 - s) * (1 - t), p10 = s * (1 - t), p01 = (1 - s) * t, p11 = s * t;
      const a = much[o] * p00 + much[o + 1] * p10 + much[o + n] * p01 + much[o + n + 1] * p11;
      if (a < 0.01) continue;
      const q = 4 * (y * all + x);
      if (d[q + 3] < 250) continue;
      const l = 0.3 * d[q] + 0.59 * d[q + 1] + 0.11 * d[q + 2], around = light[o] * p00 + light[o + 1] * p10 + light[o + n] * p01 + light[o + n + 1] * p11, detail = Math.max(0.35, Math.min(1.9, l / Math.max(12, around))) ** 0.75;
      for (let e = 0; e < 3; e++) { const h = 4 * o + e, w = 4 * n; d[q + e] += a * (Math.min(255, detail * (c[h] * p00 + c[h + 4] * p10 + c[h + w] * p01 + c[h + w + 4] * p11)) - d[q + e]); }
    }
  }
  return true;
}
