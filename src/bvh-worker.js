// The slow jobs, away from the picture: which way Google's surfaces face, search trees for collisions, moving the Albany map onto
// Google's ground, reading the sun off the shadows, and finding the parts of a drone in its skin.
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { takeApart } from './design.js';
import { normals } from './normals.js';
import { bend } from './scope-math.js';
import { sunFit } from './sunfit.js';

const jobs = {
  /** The same mesh with a direction for every corner. */
  face({ position, uv, index, up, deep }) {
    const { from, normal, index: ix } = normals(position, index, { up, deep }), n = from.length, p = new Float32Array(n * 3), t = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const f = from[i]; p[3 * i] = position[3 * f]; p[3 * i + 1] = position[3 * f + 1]; p[3 * i + 2] = position[3 * f + 2]; t[2 * i] = uv[2 * f]; t[2 * i + 1] = uv[2 * f + 1]; }
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 3 * n; i++) { const v = p[i], k = i % 3; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v; }
    const [x, y, z] = low.map((v, k) => (v + high[k]) / 2);
    let far = 0;
    for (let i = 0; i < n; i++) far = Math.max(far, (p[3 * i] - x) ** 2 + (p[3 * i + 1] - y) ** 2 + (p[3 * i + 2] - z) ** 2);
    return { position: p, uv: t, normal, index: n < 65536 ? Uint16Array.from(ix) : ix, ball: [x, y, z, Math.sqrt(far)] };
  },
  design({ position, index, eye }) { const d = takeApart(position, index, { eye }); return { design: d, give: d?.parts.map((p) => p.index.buffer) }; },
  sun({ height, color, n, cell }) { return { sun: sunFit(height, color, n, cell) }; },
  tree({ position, index, bend: how, tree }) {
    const out = how ? bend(position, how) : null;
    if (tree === false) return { position: out };
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(out ?? position, 3));
    if (index) g.setIndex(new BufferAttribute(index, 1));
    const s = MeshBVH.serialize(new MeshBVH(g, { indirect: true, targetLeafSize: 8 }), { cloneBuffers: false });
    return { tree: s, position: out, give: [...s.roots, s.indirectBuffer?.buffer] };
  },
};

self.onmessage = ({ data }) => {
  const { id, job = 'tree' } = data;
  try {
    const { give = [], ...out } = jobs[job](data);
    self.postMessage({ id, ...out }, [...new Set([...give, ...Object.values(out).map((v) => v?.buffer)].filter((b) => b instanceof ArrayBuffer))]);
  } catch (err) {
    self.postMessage({ id, error: String(err?.stack ?? err) });
  }
};
