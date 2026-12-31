// What makes looking for the first triangle on a line quick: a tree of boxes over a mesh. Made in the workers, it takes a few milliseconds each.
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export const NEAR = 12; // half of how rough a tile is, in meters: finer ones can be hit, so they bring their search tree along

export function treeOf(position, index) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  if (index) g.setIndex(new BufferAttribute(index, 1));
  return MeshBVH.serialize(new MeshBVH(g, { indirect: true, targetLeafSize: 8 }), { cloneBuffers: false });
}

/** Everything of a tree that can be handed over without a copy. */
export const loose = (tree) => (tree ? [...tree.roots, tree.indirectBuffer?.buffer] : []);
