// The slow jobs, away from the picture: getting Google's tiles and unpacking them, search trees for collisions, moving the Albany map onto
// Google's ground, reading the sun off the shadows, finding the parts of a drone in its skin, and the ground around a house with its colors.
import { plot } from './bare.js';
import { takeApart } from './design.js';
import { finish, tile } from './glb.js';
import { bend } from './scope-math.js';
import { NEAR, loose, treeOf } from './search-tree.js';
import { sunFit } from './sunfit.js';
import { garden } from './yard.js';

const jobs = {
  /** One of Google's tiles, from its address to what the graphics card needs. When it is packed in another way its bytes come back as they are. */
  async tile({ url, turn, deep, signal }) {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(`Google answered ${r.status}`);
    const buffer = await r.arrayBuffer(), t = await tile(buffer, { turn, deep }, (bytes, type) => createImageBitmap(new Blob([bytes], { type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    if (t && deep < NEAR) for (const p of t.parts) p.tree = treeOf(p.position, p.index);
    return t ? { ...t, give: t.parts.flatMap((p) => [p.position.buffer, p.index.buffer, p.packed.corners.buffer, p.photo, ...loose(p.tree)]) } : { buffer, give: [buffer] };
  },
  /** The same for a mesh that another loader has read. */
  face({ position, uv, index, up, deep }) { const r = finish(position, uv, index, { up, deep }); return { ...r, give: [r.packed.corners.buffer] }; },
  design({ position, index, eye }) { const d = takeApart(position, index, { eye }); return { design: d, give: d?.parts.map((p) => p.index.buffer) }; },
  sun({ height, color, n, cell }) { return { sun: sunFit(height, color, n, cell) }; },
  yard(it) { return garden(it); },
  plot(it) { return plot(it); },
  tree({ position, index, bend: how, tree }) {
    const out = how ? bend(position, how) : null;
    if (tree === false) return { position: out };
    const s = treeOf(out ?? position, index);
    return { tree: s, position: out, give: loose(s) };
  },
};

const running = new Map(); // what can still be called off

self.onmessage = async ({ data }) => {
  const { id, job = 'tree', stop } = data;
  if (stop) { running.get(stop)?.abort(); return; }
  try {
    let signal;
    if (job === 'tile') { const c = new AbortController(); running.set(id, c); ({ signal } = c); }
    const { give = [], ...out } = await jobs[job]({ ...data, signal });
    self.postMessage({ id, ...out }, [...new Set([...give, ...Object.values(out).map((v) => v?.buffer)].filter((b) => b instanceof ArrayBuffer || b instanceof ImageBitmap))]);
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  } finally { running.delete(id); }
};
