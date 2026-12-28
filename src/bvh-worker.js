// Two slow jobs, away from the picture: search trees for collisions, and moving the Albany map onto Google's ground.
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { bend } from './scope-math.js';

self.onmessage = ({ data }) => {
  const { id, position, index } = data;
  try {
    let out = null;
    if (data.bend) out = bend(position, data.bend);
    if (data.tree === false) return self.postMessage({ id, position: out }, [out.buffer]);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(out ?? position, 3));
    if (index) g.setIndex(new BufferAttribute(index, 1));
    const s = MeshBVH.serialize(new MeshBVH(g, { indirect: true, targetLeafSize: 8 }), { cloneBuffers: false });
    const give = [...s.roots, s.indirectBuffer?.buffer, out?.buffer].filter((b) => b instanceof ArrayBuffer);
    self.postMessage({ id, tree: s, position: out }, give);
  } catch (err) {
    self.postMessage({ id, error: String(err?.stack ?? err) });
  }
};
