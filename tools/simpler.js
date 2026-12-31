// Simpler shapes of a model for when it is farther away: fewer triangles with the same picture, and then ones without any, where every triangle has one color of its own, taken out of the picture.
import { MeshoptSimplifier as Simple } from 'meshoptimizer';

const linear = (v) => (v / 255) ** 2.2, SPOTS = [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [3, 3, 1], [3, 1, 3], [1, 3, 3]];

/** of: { position, normal, uv, index }. picture: { size, color, rough } as numbers, three for a dot. cell: about how fine it is, in meters. Gives fine(triangles, error): with its picture, and plain(triangles, error): without. */
export async function simpler({ position: p, normal, uv, index: ix }, { size, color, rough }, cell) {
  await Simple.ready;
  const position = Float32Array.from(p), index = Uint32Array.from(ix), n = position.length / 3, traits = new Float32Array(5 * n), cells = new Map(), key = (q) => q.map((v) => Math.floor(v / cell)).join();
  for (let i = 0; i < n; i++) traits.set([normal[3 * i], normal[3 * i + 1], normal[3 * i + 2], 3 * uv[2 * i], 3 * uv[2 * i + 1]], 5 * i); // which way it faces and its place in the picture should stay as they are
  const mix = (A, k, v, w, c) => w[0] * A[k * v[0] + c] + w[1] * A[k * v[1] + c] + w[2] * A[k * v[2] + c], spots = SPOTS.map((w) => { const s = w[0] + w[1] + w[2]; return w.map((x) => x / s); });
  for (let t = 0; t < index.length; t += 3) for (const w of spots) { // the fine one is known by many spots on it
    const v = [index[t], index[t + 1], index[t + 2]], q = [0, 1, 2].map((c) => mix(position, 3, v, w, c)), k = key(q);
    (cells.get(k) ?? cells.set(k, []).get(k)).push([q, [0, 1, 2].map((c) => mix(normal, 3, v, w, c)), [mix(uv, 2, v, w, 0), mix(uv, 2, v, w, 1)]]);
  }
  const closest = (q, m) => { let best = [0, 0], low = Infinity; const [x, y, z] = q.map((v) => Math.floor(v / cell)); for (let r = 1; r < 6 && low === Infinity; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) for (const [a, b, at] of cells.get(`${x + i},${y + j},${z + k}`) ?? []) { const d = (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2 + 0.4 * cell * cell * (1 - b[0] * m[0] - b[1] * m[1] - b[2] * m[2]); if (d < low) { low = d; best = at; } } return best; };
  const least = (triangles, error) => { const few = Simple.simplifyWithAttributes(index, position, 3, traits, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, 3 * triangles, error, ['Prune', 'Permissive'])[0]; return few.length <= 3 * triangles * 1.6 ? few : Simple.simplifySloppy(index, position, 3, null, 3 * triangles, 0.5)[0]; };
  return {
    fine(triangles, error) {
      const known = new Map(), o = { position: [], normal: [], uv: [], index: [] };
      for (const v of least(triangles, error)) { if (!known.has(v)) { known.set(v, o.uv.length / 2); for (let k = 0; k < 3; k++) { o.position.push(position[3 * v + k]); o.normal.push(normal[3 * v + k]); } o.uv.push(uv[2 * v], uv[2 * v + 1]); } o.index.push(known.get(v)); }
      return o;
    },
    plain(triangles, error) {
      const list = least(triangles, error), o = { position: [], normal: [], color: [] };
      for (let t = 0; t < list.length; t += 3) {
        const v = [list[t], list[t + 1], list[t + 2]], sum = [0, 0, 0, 0];
        for (const w of spots) { const [a, b] = closest([0, 1, 2].map((c) => mix(position, 3, v, w, c)), [0, 1, 2].map((c) => mix(normal, 3, v, w, c))), at = (x) => Math.max(0, Math.min(size - 1, Math.floor(x * size))), d = 3 * (at(b) * size + at(a)); for (let k = 0; k < 3; k++) sum[k] += linear(color[d + k]); sum[3] += rough[d] / 255; }
        const c = sum.map((x, k) => Math.round(255 * Math.min(1, k < 3 ? (x / spots.length) ** (1 / 2.2) : x / spots.length)));
        for (const i of v) { for (let k = 0; k < 3; k++) { o.position.push(position[3 * i + k]); o.normal.push(normal[3 * i + k]); } o.color.push(...c); }
      }
      return o;
    },
  };
}
